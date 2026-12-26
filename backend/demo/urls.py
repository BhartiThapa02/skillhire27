from django.urls import path

from .views import DemoView

urlpatterns = [path("auth/demo", DemoView.as_view())]